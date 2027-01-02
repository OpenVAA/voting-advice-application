import { ENTITY_TYPE, isObjectType, OBJECT_TYPE, removeDuplicates } from '@openvaa/data';
import { ObjectFilter } from '@openvaa/filters';
import { unwrapEntity } from '#lib/utils/entities.ts';
import type { AnyEntityVariant, AnyNominationVariant, EntityType } from '@openvaa/data';

/**
 * The entity types a nomination's parent can have.
 */
type ParentType = Exclude<EntityType, 'candidate'>;

/**
 * For each parent `EntityType`, the getter of a nomination's parent nomination of that type. A candidate on a faction gets its party list through the faction.
 */
const PARENT_NOMINATION: Record<ParentType, (nomination: AnyNominationVariant) => AnyNominationVariant | null> = {
  alliance: (nomination) => parentNominationOfType(nomination, ENTITY_TYPE.Alliance),
  faction: (nomination) => parentNominationOfType(nomination, ENTITY_TYPE.Faction),
  organization: (nomination) =>
    isObjectType(nomination, OBJECT_TYPE.CandidateNomination)
      ? nomination.organizationNomination
      : parentNominationOfType(nomination, ENTITY_TYPE.Organization)
};

/**
 * Create filters for all parent nomination types that exist in the `nominations` array.
 * @param nominations - The nominations of an `EntityType` for which to build filters.
 * @param names - The names of the filters for each parent nomination type.
 * @param locale - The locale used for sorting values.
 * @returns
 */
export function buildParentFilters({
  nominations,
  names,
  locale
}: {
  nominations: Array<AnyNominationVariant>;
  names: Record<ParentType, string>;
  locale: string;
}): Array<ObjectFilter<MaybeWrappedEntityVariant, AnyEntityVariant>> {
  const filters = [];

  for (const [type, getParent] of Object.entries(PARENT_NOMINATION) as Array<
    [ParentType, (typeof PARENT_NOMINATION)[ParentType]]
  >) {
    const parents = removeDuplicates(
      nominations
        .map(getParent)
        .filter((p) => p != null)
        .map((p) => p.entity)
    );
    if (!parents.length) continue;

    filters.push(
      new ObjectFilter<MaybeWrappedEntityVariant, AnyEntityVariant>(
        {
          // We perform the filters on the parent `Entity` objects, which may be wrapped in a `Match`. This unseemly horror can be refactored when `@openvaa/data` is updated
          entityGetter: (target) => {
            const { nomination } = unwrapEntity(target);
            return ((nomination ? getParent(nomination) : null) ?? {}) as AnyEntityVariant;
          },
          // The property of the parent `Nomination` whose `id` we are interested in
          property: 'entity',
          // Use the `Entity`’s id
          keyProperty: 'id',
          // The property of the parent `Entity`’s to display in the filter
          labelProperty: 'shortName',
          // All of the parent `Entity` objects
          objects: parents,
          id: type,
          // The title of the filter
          name: names[type]
        },
        locale
      )
    );
  }

  return filters;
}

/**
 * The parent nomination of `nomination` when its entity is of `type`, otherwise `null`.
 */
function parentNominationOfType(nomination: AnyNominationVariant, type: ParentType): AnyNominationVariant | null {
  const parent = nomination.parentNomination;
  return parent?.entityType === type ? parent : null;
}
