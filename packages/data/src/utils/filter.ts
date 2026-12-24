import type { EntityType, FilterTargets, FilterValue, Id, QuestionAndCategoryBaseData } from '../internal';

/**
 * Perform a simple match between filter values and target.
 * @param filter - The values to include
 * @param target - The target values to match against
 * @returns True if the filter is empty or includes any of the target.
 */
export function match<TValue>({
  filter,
  target
}: {
  filter?: FilterValue<TValue>;
  target?: FilterValue<TValue>;
}): boolean {
  if (filter == null || (Array.isArray(filter) && filter.length === 0)) return true;
  if (target == null || (Array.isArray(target) && target.length === 0)) return false;
  if (!Array.isArray(filter)) filter = [filter];
  if (!Array.isArray(target)) target = [target];
  return target.some((t) => filter.includes(t));
}

/**
 * The filter values of a `Question` or `QuestionCategory`.
 */
export type QuestionFilters = Pick<
  QuestionAndCategoryBaseData,
  'electionIds' | 'electionRounds' | 'constituencyIds' | 'entityType'
>;

/**
 * The targets of `filtersApplyToIds`: `FilterTargets` with elections and constituencies given by id.
 */
export type FilterTargetIds = {
  electionIds?: FilterValue<Id> | null;
  electionRounds?: FilterValue<number> | null;
  constituencyIds?: FilterValue<Id> | null;
  entityType?: FilterValue<EntityType> | null;
};

/**
 * Check whether a set of question filters applies to the given targets. Elections and constituencies are compared by id. A target that is not given is not checked.
 * @param filters - The filter values to check.
 * @param targets - The targets to check for.
 * @returns True if every filter matches its target.
 */
export function filtersApplyTo(filters: QuestionFilters, targets: FilterTargets): boolean {
  return filtersApplyToIds(filters, {
    electionIds: targets.elections && [targets.elections].flat().map((e) => e.id),
    electionRounds: targets.electionRounds,
    constituencyIds: targets.constituencies && [targets.constituencies].flat().map((c) => c.id),
    entityType: targets.entityType
  });
}

/**
 * Check whether a set of question filters applies to the given targets, with elections and constituencies given by id. A target that is not given is not checked.
 * @param filters - The filter values to check.
 * @param targets - The targets to check for.
 * @returns True if every filter matches its target.
 */
export function filtersApplyToIds(
  { electionIds, electionRounds, constituencyIds, entityType }: QuestionFilters,
  targets: FilterTargetIds
): boolean {
  if (targets.electionIds && !match({ filter: electionIds ?? undefined, target: targets.electionIds })) return false;
  if (targets.electionRounds && !match({ filter: electionRounds ?? undefined, target: targets.electionRounds }))
    return false;
  if (targets.entityType && !match({ filter: entityType ?? undefined, target: targets.entityType })) return false;
  if (targets.constituencyIds && !match({ filter: constituencyIds ?? undefined, target: targets.constituencyIds }))
    return false;
  return true;
}
