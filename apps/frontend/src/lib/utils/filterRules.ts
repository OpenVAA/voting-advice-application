import {
  FILTER_TYPE,
  isEnumeratedFilter,
  isFilterType,
  isMissing,
  isTextFilter,
  MISSING_FILTER_VALUE
} from '@openvaa/filters';
import type { AnyEntityVariant } from '@openvaa/data';
import type { Filter } from '@openvaa/filters';

/** How a filter is set, in plain data. What is left out does not narrow the list, so `{}` turns the filter off. */
export type FilterRules = {
  /** For a filter with options: the ids of those let through, with `null` for the entities without a value. An empty list lets none through. */
  values?: Array<string | null>;
  /** For a filter by text: what the value must contain. */
  text?: string;
  /** For a filter by number: the smallest and the largest value let through. */
  min?: number;
  max?: number;
  /** For a filter by number: whether the entities without a value are left out. */
  excludeMissing?: boolean;
};

type AnyFilter = Filter<MaybeWrappedEntityVariant, unknown>;

/**
 * Sets a filter.
 * @returns Whether the filter takes such rules: `false` when they hold a member meant for a filter of another kind, and nothing is then set.
 */
export function setFilterRules(filter: AnyFilter, { values, text, min, max, excludeMissing }: FilterRules): boolean {
  const isText = isTextFilter<MaybeWrappedEntityVariant>(filter);
  const isNumber = isFilterType(filter, FILTER_TYPE.NumberQuestionFilter);
  const isEnumerated = isEnumeratedFilter<MaybeWrappedEntityVariant, AnyEntityVariant>(filter);
  if (text !== undefined && !isText) return false;
  if ([min, max, excludeMissing].some((rule) => rule !== undefined) && !isNumber) return false;
  if (values !== undefined && !isEnumerated) return false;
  if (isText) filter.include = text;
  else if (isNumber) {
    filter.min = min;
    filter.max = max;
    filter.excludeMissing = excludeMissing;
  } else if (isEnumerated) filter.include = values?.map((value) => value ?? MISSING_FILTER_VALUE);
  return true;
}

/** How a filter is set now. */
export function filterRulesOf(filter: AnyFilter): FilterRules {
  if (!filter.active) return {};
  if (isTextFilter<MaybeWrappedEntityVariant>(filter)) return { text: filter.include };
  if (isFilterType(filter, FILTER_TYPE.NumberQuestionFilter)) {
    const { min, max, excludeMissing } = filter;
    return { ...(min != null && { min }), ...(max != null && { max }), ...(excludeMissing && { excludeMissing }) };
  }
  if (isEnumeratedFilter<MaybeWrappedEntityVariant, AnyEntityVariant>(filter))
    return { values: filter.include.map((value) => (isMissing(value) ? null : (value as string))) };
  return {};
}
