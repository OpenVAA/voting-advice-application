import type { EntityType } from '@openvaa/data';

/**
 * The places the few-nominations warning can be shown in.
 * - `results`: a warning line above the election's results
 * - `picker`: beside the election on the election picker and beside the constituency on the constituency picker
 */
export const FEW_NOMINATIONS_PLACEMENTS = ['results', 'picker'] as const;

/**
 * A place the few-nominations warning can be shown in, see {@link FEW_NOMINATIONS_PLACEMENTS}.
 */
export type FewNominationsPlacement = (typeof FEW_NOMINATIONS_PLACEMENTS)[number];

/**
 * The entity types the few-nominations warning counts, in the order the warnings are listed.
 */
export const FEW_NOMINATIONS_ENTITY_TYPES = ['candidate', 'organization'] as const satisfies ReadonlyArray<EntityType>;

/**
 * An entity type the few-nominations warning counts, see {@link FEW_NOMINATIONS_ENTITY_TYPES}.
 */
export type FewNominationsEntityType = (typeof FEW_NOMINATIONS_ENTITY_TYPES)[number];

/**
 * The few-nominations warning setting: a warning shown where an election has fewer nominated entities of a type than that type's threshold.
 */
export type FewNominationsWarningSettings = {
  /**
   * The threshold per entity type. A threshold is "fewer than": 6 warns when 1 to 5 entities of the type are nominated. An unset threshold never warns for its type.
   */
  thresholds: Partial<Record<FewNominationsEntityType, number>>;
  /**
   * The places the warning is shown in, see {@link FEW_NOMINATIONS_PLACEMENTS}. An empty list shows the warning nowhere.
   */
  showIn: Array<FewNominationsPlacement>;
};

/**
 * Whether a number of nominated entities is few.
 * @param count - The number of nominated entities of one type
 * @param threshold - That type's threshold
 * @returns `true` only when the threshold is set and the count is above zero and below it; zero nominations is not "few"
 */
export function isFewNominations(count: number, threshold?: number): boolean {
  return threshold != null && count > 0 && count < threshold;
}

/**
 * The entity types for which the few-nominations warning is shown in a place.
 * @param counts - The number of nominated entities per type; a type missing here never warns
 * @param setting - The `elections.fewNominationsWarning` setting
 * @param place - The place asking
 * @returns The warned entity types in the order of {@link FEW_NOMINATIONS_ENTITY_TYPES}, or `[]` when the setting does not show the warning in `place`
 */
export function fewNominationTypes({
  counts,
  setting,
  place
}: {
  counts: Partial<Record<FewNominationsEntityType, number>>;
  setting: FewNominationsWarningSettings;
  place: FewNominationsPlacement;
}): Array<FewNominationsEntityType> {
  if (!setting.showIn.includes(place)) return [];
  return FEW_NOMINATIONS_ENTITY_TYPES.filter((type) => {
    const count = counts[type];
    return count != null && isFewNominations(count, setting.thresholds[type]);
  });
}

/**
 * Whether the few-nominations warning can be shown in a place at all, so that a caller can skip counting nominations when it cannot.
 * @param setting - The `elections.fewNominationsWarning` setting
 * @param place - The place asking
 * @returns `true` only when the setting shows the warning in `place` and at least one threshold is set
 */
export function fewNominationsWarningOn({
  setting,
  place
}: {
  setting: FewNominationsWarningSettings;
  place: FewNominationsPlacement;
}): boolean {
  return (
    setting.showIn.includes(place) && FEW_NOMINATIONS_ENTITY_TYPES.some((type) => setting.thresholds[type] != null)
  );
}
