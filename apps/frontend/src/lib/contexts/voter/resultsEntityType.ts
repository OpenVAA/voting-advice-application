import type { EntityType } from '@openvaa/data';

const ENTITY_TYPE_BY_TAB: Readonly<Record<string, EntityType>> = {
  candidates: 'candidate',
  organizations: 'organization',
  alliances: 'alliance'
};

/**
 * Resolve the entity type shown for a results election: the type `entityTab` names when the election has it, otherwise the election's first type.
 * @param availableTypes - The election's entity types in display order, or `undefined` when there is no election.
 * @param entityTab - The `entityTab` route param, if any.
 * @returns The entity type, or `undefined` when the election has no entity types.
 */
export function resolveResultsEntityType({
  availableTypes,
  entityTab
}: {
  availableTypes: ReadonlyArray<EntityType> | undefined;
  entityTab: string | undefined;
}): EntityType | undefined {
  if (!availableTypes?.length) return undefined;
  const fromTab = entityTab ? ENTITY_TYPE_BY_TAB[entityTab] : undefined;
  if (fromTab && availableTypes.includes(fromTab)) return fromTab;
  return availableTypes[0];
}
